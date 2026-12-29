import { HOUR, MIN, VERSION, W, clamp, log, now, rnd } from "../core/00-core.js";
import { plockMsg, plockSend, plockPeer, plsetMsg, plopenMsg, plnoMsg, plalertMsg } from "../game/41-lock-items.js";
import { S, ST, save } from "../core/01-settings.js";
import { P, addArousal, allowed, amountSay, anaCache, charOf, chastity, craftText, hasPenis, hasVagina, holeStat, holeWord, inRoom, me, nameOf, nameOfC, parseAmount, partnerHit, plugLabel, plugged, restrictions, statLog } from "../game/02-game-helpers.js";
import { local, oops, say, send, traceAdd } from "../interaction/03-talking.js";
import { LINES, line } from "../interaction/04-lines.js";
import { HOLES, leakMess, ourBellyStage, ourCups, pregStage } from "./05-body.js";
import { TOY_WORDS, kindOf, myToys, toyAct, toyActs } from "./06-toys.js";
import { receiveInside, receiveOn } from "../interaction/07-receiving.js";
import { gapeUse, toySize } from "./08-stretch-and-clock.js";
import { washBody } from "./10-washing.js";
import { bridgeNudge, seedSnap, seedBooked } from "../game/11-bridge.js";
import { refreshPage } from "../ui/14-page.js";
import { statSummary } from "../ui/15-stats-page.js";
import { ACTIONS, MOODS, MOOD_NAME, actionSeen, lastTouch, mkey, moodStamp, moodWith } from "../advanced/16-moods-actions.js";
import { ballsDrain, finishPrompt, loadFactor, reactionBand, sealHole, soreAdd, soreOf, soreSpot, sorenessBand } from "../advanced/17-sore-balls-finish.js";
import { achCheck, scene, sceneAdd, sceneTouch } from "../advanced/18-scene-achievements.js";
import { desireTouch } from "../advanced/21-desire.js";
import { RC_WHY, cleanRc, rcSummary, remoteCan, remoteMsg } from "../communication/22-remote.js";
import { cleanPet, petMsg, petSummary } from "../advanced/25-pet.js";
import { cleanTet, tetSummary } from "../advanced/26-tetris.js";
import { onArcadeMsg } from "../advanced/27-arcade.js";
import { msgReadIn } from "../communication/24-messages.js";
import { klockMsg, klockPeer } from "./31-chastity.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  HEARING THE ROOM: activities, orgasms, and other Playmates scripts
// ════════════════════════════════════════════════════════════════════════════════════════════════
const peers = new Map();             // member number → { ver, at, toys, stage, cups, name }
let lastOut = null;                  // what I'm doing to someone: { target, hole, strap, kind, ml, potent, at }
const lastIn = new Map();            // who's doing it to me: mn → { hole, cum, strap, kind, ml, at }
const mouthOnMe = new Map();         // mn → when they last licked/kissed my vulva
const pendingInfer = new Map();      // mn → timeout
const bnbWait = new Map();           // 0.34.27: "mn:time" → timeout, waiting to see whether BnB's Dispensary narrates the load
let nextFinish = null;               // { mode: "on", area } set by command

const PEN_HOLE = { ItemVulva: "vulva", ItemButt: "butt", ItemMouth: "stomach", ItemMouth2: "stomach", ItemMouth3: "stomach" };
const CUM_TOY = /cum|ejaculat|squirt|breed|seed|load|spurt/;
// the game's own penetrating assets (same list as BnB's shared/holes.js USE_ASSET) and words that make a crafted item one
const PEN_ASSETS = { Penis: 3, SmallDildo: 2, LargeDildo: 4, StraponPanties: 3, StrapOnSmooth: 3, StrapOnStuds: 3, Tentacles: 4, UnicornHorn: 3, DildocornHorn: 4, GrilledSausage: 2, DildoGag: 3 };
const PEN_WORD = /dildo|strap ?on|phallus|\bcock\b|penis|tentacle|vibrator|\bknot/;
function dictGet(D, k) { const e = (Array.isArray(D) ? D : []).find((x) => x && x[k] != null); return e ? e[k] : null; }
const dictTag = (D, tag, field) => { const e = (Array.isArray(D) ? D : []).find((x) => x && x.Tag === tag); return e ? e[field] : null; };
function activityFacts(data) {
  const D = Array.isArray(data.Dictionary) ? data.Dictionary : [];
  // the usual shape is { ActivityName }, { SourceCharacter }, { TargetCharacter }, { FocusGroupName }; older tagged entries
  // and the message text ("ChatOther-ItemButt-PenetrateSlow") are read as a fallback
  const cm = /^Chat(?:Other|Self)-(\w+)-(\w+)/.exec(String(data.Content || ""));
  const name = String(dictGet(D, "ActivityName") || dictTag(D, "ActivityName", "Text") || (cm ? cm[2] : "") || "");
  const src = Number(dictGet(D, "SourceCharacter")) || Number(dictTag(D, "SourceCharacter", "MemberNumber")) || Number(data.Sender) || 0;
  let tgt = Number(dictGet(D, "TargetCharacter")) || Number(dictTag(D, "TargetCharacter", "MemberNumber")) || 0;
  if (!tgt && cm && /^ChatSelf/.test(String(data.Content))) tgt = src;
  const grp = String(dictGet(D, "FocusGroupName") || (cm ? cm[1] : "") || "");
  const A = D.find((x) => x && x.Tag === "ActivityAsset");
  return { name, src, tgt, grp, assetName: A ? String(A.AssetName || "") : "", assetGroup: A ? String(A.GroupName || "") : "", craftName: A ? String(A.CraftName || "") : "" };
}
// what's penetrating: a real penis, a strap-on, a toy or a tentacle (a crafted one with cum words can cum too)
function penOf(f) {
  const hole = PEN_HOLE[f.grp]; if (!hole) return null;
  const byName = /^(?:Penetrate|Insert|Thrust|Fuck|Peg)/i.test(f.name);
  const a = f.assetName, C = a ? charOf(f.src) : null;
  const it = C && (C.Appearance || []).find((i) => i && i.Asset && i.Asset.Name === a && (!f.assetGroup || (i.Asset.Group && i.Asset.Group.Name === f.assetGroup)));
  const t = it ? craftText(it) || f.craftName.toLowerCase() : f.craftName.toLowerCase();
  const toyish = !!a && a !== "Penis" && (!!PEN_ASSETS[a] || PEN_WORD.test(t) || PEN_WORD.test(a.toLowerCase()));
  // a held toy used on a pussy or ass (MasturbateItem and friends) counts too
  const byToy = !byName && toyish && hole !== "stomach" && /^(?:MasturbateItem|Masturbate(?!Hand|Tongue|Fist)|Push|Slide|Pump|Stuff|Plunge)/i.test(f.name);
  if (!byName && !byToy) return null;
  const rough = /Fast|Rough|Hard/i.test(f.name);
  if (!a || a === "Penis") return { hole, tool: "cock", cum: true, strap: false, kind: "cum", ml: 0, potent: true, rough, size: Number(S.cockSize) || 4, label: "cock" };
  const tool = /tentacle/i.test(a + " " + t) ? "tentacle" : /strap/i.test(a + " " + t) || f.assetGroup === "ItemPelvis" ? "strap" : "toy";
  const label = String((it && it.Craft && it.Craft.Name) || f.craftName || (tool === "strap" ? "strap-on" : tool === "tentacle" ? "tentacle" : (it && it.Asset && it.Asset.Description ? String(it.Asset.Description).toLowerCase() : /dildo/i.test(a) ? "dildo" : "toy"))).slice(0, 40);
  const size = it ? toySize(it).size : PEN_ASSETS[a] || 3;
  const base = { hole, tool, strap: tool !== "tentacle", rough, size, label };
  if (!CUM_TOY.test(t)) return Object.assign(base, { cum: false });
  return Object.assign(base, { cum: true, kind: kindOf(t), ml: parseAmount(t, 250), potent: TOY_WORDS.breed.test(t) });
}
const fuckNext = {}, actSeen = {}, actRoughNext = {}, penReactNext = {};
function fuckedNow() { let best = 0, at = 0; for (const [mn, v] of lastIn) if (now() - v.at < 60000 && v.at > at && charOf(mn)) { best = mn; at = v.at; } return best; }
// the act line: {n} = the giver, {t} = the receiver. phase: "first" | "rough" | ""
function actText(giver, receiver, pen, phase) {
  const G = charOf(giver), caged = G && hasPenis(G) && chastity(G).cage, tool = pen.tool || (pen.strap ? "strap" : "cock"), c = [];
  if (pen.hole === "stomach") c.push("act_throat_" + tool + "_" + phase, "act_throat_" + tool, "act_throat_" + phase, "act_throat");
  if (tool === "strap" && caged && phase === "first") c.push("act_strap_caged");
  c.push("act_" + tool + "_" + phase, "act_" + tool, "act_toy_" + phase, "act_toy");
  const key = c.find((k) => k && !/_$/.test(k) && LINES[k]); if (!key) return "";
  return line(mkey(key, moodWith(giver === me() ? receiver : giver)), giver, { t: receiver, hole: pen.hole, toy: pen.label });
}
// the body line for whoever is being fucked (me, or someone without Playmates)
function bodyKey(R, pen, isMe) {
  const pe = hasPenis(R), cg = chastity(R);
  const band = isMe ? sorenessBand(soreSpot(pen.hole)) : "";
  if (band && LINES["fuckin_" + pen.hole + "_" + band]) return "fuckin_" + pen.hole + "_" + band;
  if (isMe && soreOf(soreSpot(pen.hole)) >= 6 && LINES["fuckin_" + pen.hole + "_sore"]) return "fuckin_" + pen.hole + "_sore";
  let key = "fuckin_" + pen.hole + (pen.hole === "butt" && pe ? (cg.cage ? "_cage" : "_free") : "");
  if (isMe && S.gapeOn && (pen.hole === "butt" || pen.hole === "vulva") && ST.gape[pen.hole]) {
    const o = ST.gape[pen.hole].open, v = o >= 7 ? "_loose" : o <= 3 ? "_tight" : "";
    if (v && (!(pen.hole === "butt" && pe) || Math.random() < 0.5)) key = "fuckin_" + pen.hole + v;
  }
  return LINES[key] ? key : LINES["fuckin_" + pen.hole] ? "fuckin_" + pen.hole : "";
}
// stats for the start of a penetration scene (once per partner + hole every 3 min)
function sceneStats(giver, receiver, pen) {
  const hs = holeStat(pen.hole), sz = Number(pen.size) || 0;
  if (receiver === me()) {
    ST.stats.uses[hs] = (ST.stats.uses[hs] || 0) + 1;
    if (sz > (ST.stats.biggest[hs] || 0)) ST.stats.biggest[hs] = sz;
    partnerHit(giver, (pen.tool === "cock" ? "fucked your " : pen.tool === "strap" ? "pegged your " : "toyed your ") + holeWord(pen.hole), { hole: pen.hole });
    statLog(nameOf(giver) + (pen.tool === "cock" ? " started fucking your " : pen.tool === "strap" ? " started pegging your " : " put a " + (pen.label || "toy") + " in your ") + holeWord(pen.hole));
  } else if (giver === me()) {
    if (pen.tool === "cock") ST.stats.fucked++; else if (pen.tool === "strap") ST.stats.pegged++; else ST.stats.toyed++;
    partnerHit(receiver, (pen.tool === "cock" ? "you fucked their " : pen.tool === "strap" ? "you pegged their " : "you toyed their ") + holeWord(pen.hole), { hole: pen.hole });
    statLog("You started " + (pen.tool === "cock" ? "fucking " : pen.tool === "strap" ? "pegging " : "toying ") + nameOf(receiver) + "'s " + holeWord(pen.hole));
  }
  save();
}
const due = (map, k, ms) => { if (now() < (map[k] || 0)) return false; map[k] = now() + ms; return true; };
const fuckGap = () => clamp(Number(S.fuckEvery) || 40, 8, 600) * 1000 * rnd(0.8, 1.3);
// one penetration seen: works out which lines to say. Returns what it did (for the trace).
function penLines(giver, receiver, pen) {
  if (!S.on || !S.fuckLines) return "lines off (Narration → Lines while being fucked)";
  const k = giver + ":" + receiver + ":" + pen.hole, iGive = giver === me(), iTake = receiver === me();
  const first = now() - (actSeen[k] || 0) > 3 * MIN; actSeen[k] = now();
  if (first) sceneStats(giver, receiver, pen);
  const other = iGive ? receiver : giver, otherHasPM = peers.has(other), mood = moodWith(other);
  sceneTouch(other, (iGive ? "gave " : "took ") + pen.tool + " " + pen.hole);
  // the act: the giver's script says it; if the giver has no Playmates, the receiver's script does (0.34.31: only with opt-in)
  const sayAct = iGive || (iTake && !otherHasPM && S.narrateNoPM);
  let act = "", phase = "";
  if (sayAct && first) phase = "first";
  else if (sayAct && pen.rough && due(actRoughNext, k, 25000)) phase = "rough";
  if (phase) act = actText(giver, receiver, pen, phase);
  // the body: the receiver's script says it; if the receiver has no Playmates, the giver's script does (0.34.31: only with opt-in)
  let body = "", bodyNote = "";
  const bodyMine = iTake || (iGive && !otherHasPM && S.narrateNoPM);
  if (bodyMine && due(fuckNext, "in:" + k, fuckGap())) {
    const R = charOf(receiver), key = R ? bodyKey(R, pen, iTake) : "";
    if (key) body = line(/_sore$/.test(key) ? key : mkey(key, mood), receiver, { t: giver, hole: pen.hole });
    bodyNote = key;
  } else if (iGive && !act && due(fuckNext, "out:" + k, fuckGap())) {
    body = line(pen.strap ? "fuckout_strap" : "fuckout_cock", me(), { t: receiver, hole: pen.hole }); bodyNote = "giver line";
  }
  if (iTake && allowed(giver)) {   // soreness, arousal and leaks only from people your consent settings allow
    const spot = soreSpot(pen.hole), over = Math.max(0, (Number(pen.size) || 3) - ((ST.gape[pen.hole] || {}).trained || 5));
    soreAdd(spot, ((pen.rough ? 0.5 : 0.2) + over * 0.1) * (pen.rough ? 1.4 : 1));
    addArousal(soreOf(spot) >= 8 ? 1 : pen.rough ? 4 : 3);
    if (hasPenis(P()) && !chastity(P()).cage && Math.random() < 0.3) leakMess("cum", ["thighs"], 0.3);
    desireTouch(giver, "pen");
  } else if (iGive) { addArousal(2); finishPrompt(receiver, pen); }
  const text = [act, body].filter(Boolean).join(" ");
  if (text) say(text, { ambient: !act || phase === "rough" });
  if (iTake && allowed(giver) && soreOf(soreSpot(pen.hole)) < 3) {
    const uses = scene ? Number(scene.acts["took " + pen.tool + " " + pen.hole]) || 0 : 0;
    const band = reactionBand(soreSpot(pen.hole), uses);
    if (band && due(penReactNext, k, 35000)) say(line("react_" + band, me(), { t: giver, area: holeWord(pen.hole), act: pen.tool + " play" }), { ambient: true });
  }
  if (!text) return "penetration " + pen.hole + " by " + pen.tool + ": no line (cooldown " + Math.max(0, Math.round(((fuckNext["in:" + k] || 0) - now()) / 1000)) + "s)";
  return "penetration " + pen.hole + " by " + pen.tool + (act ? ", act " + phase : "") + (body ? ", body " + bodyNote : "");
}
function onActivity(data) {
  const f = activityFacts(data); if (!f.name) return;
  let what = "ignored";
  try { what = onActivityBody(f) || "ignored"; } catch (e) { what = "ERROR: " + String((e && e.message) || e).slice(0, 60); oops("activity", e); }
  traceAdd(f, what);
}
// returns a short "what I did" string for /pm trace. Keep that when adding actions.
function onActivityBody(f) {
  const pen = penOf(f);
  if (f.src === me() && f.tgt && f.tgt !== me()) {
    if (!pen) return actionSeen(f) || "mine, not penetration or a table action";
    lastOut = Object.assign({ target: f.tgt, at: now() }, pen);
    return "I give: " + penLines(me(), f.tgt, pen);
  }
  if (f.tgt !== me()) return pen ? "not me (" + pen.tool + " in " + pen.hole + ")" : "not me";
  if (!f.src || f.src === me()) return "on myself";
  let what = "";
  if (pen) {
    lastIn.set(f.src, Object.assign({ at: now() }, pen));
    if (allowed(f.src)) gapeUse(pen.hole, pen.tool === "cock" ? Number(S.cockSize) || 4 : pen.size || 3);   // stretching is a change to your body, so it follows your consent settings
    what = "I take: " + penLines(f.src, me(), pen);
  }
  if (f.grp === "ItemVulva" && /Lick|Kiss|Suck|Tongue/.test(f.name)) mouthOnMe.set(f.src, now());
  let milkedNow = false;
  // milking by mouth
  if ((f.grp === "ItemNipples" || f.grp === "ItemBreast") && /Suck|Lick|Nibble|Milk/.test(f.name) && ST.breast.milk > 10 && S.allowMilking && allowed(f.src)) {
    const took = Math.min(ST.breast.milk, rnd(30, 90));
    ST.breast.milk -= took; ST.stats.milked += took; ST.stats.milkedTimes++; partnerHit(f.src, "drank from you"); say(line("milked", me(), { t: f.src })); save(); bridgeNudge();
    what = "milked " + Math.round(took) + " mL"; milkedNow = true;
  }
  if (!pen && !milkedNow) { const a = actionSeen(f); if (a) what = what ? what + "; " + a : a; }
  return what || "no Playmates action for this";
}

// ── MY climax ──
function pentUpX() { if (!S.pentUp || !ST.lastClimax) return 1; const h = (now() - ST.lastClimax) / HOUR; return clamp(1 + h / 24, 1, 3) * (chastity(P()).cage ? 1.25 : 1); }
// what they were doing to me when I came (for the climax line): their table action in the last 40 s
const CLIMAX_BY = { eat: "climax_tongue", finger: "climax_fingers", fingerass: "climax_fingers", fist: "climax_fist", handjob: "climax_hand", suck: "climax_mouth", spank: "climax_spank", nipples: "climax_nipples" };
function touchedBy() { let best = null; for (const [mn, v] of lastTouch) if (now() - v.at < 40000 && charOf(mn) && CLIMAX_BY[v.id] && (!best || v.at > best[1].at)) best = [mn, v]; return best; }
function onMyClimax() {
  if (!S.on) return;
  const C = P(), c = chastity(C), ruined = !!W.ActivityOrgasmRuined;
  ST.stats.orgasms++; if (ruined) ST.stats.ruined++;
  sceneAdd("orgasms", 1);
  const out = lastOut && now() - lastOut.at < 90000 && charOf(lastOut.target) ? lastOut : null;
  const strapCum = out && out.strap && out.cum;
  const fk = fuckedNow(), tb = !fk ? touchedBy() : null;
  const realCock = hasPenis(C) && !strapCum;
  const lvl = realCock ? ballsDrain(ruined) : 1, dry = realCock && S.ballsOn && lvl < 0.25;
  if (dry) ST.dryOnce = true;
  let said = false;
  // penis (or a cum-capable strap-on in someone)
  if ((hasPenis(C) && !c.cage) || strapCum) {
    const ml = Math.max(1, Math.round((strapCum ? out.ml : (Number(S.loadMl) || 120) * pentUpX() * loadFactor(lvl)) * (ruined ? 0.3 : 1)));
    if (out && out.cum) {
      const nf = nextFinish;
      let mode = nf ? nf.mode || "on" : S.finish === "random" ? (Math.random() < 0.5 ? "in" : "on") : S.finish === "outside" ? "on" : "in";
      const area = (nf && nf.area) || ({ stomach: "face", vulva: "tummy", butt: "back" })[out.hole] || "tummy";
      const plug = !!(nf && nf.plug && mode === "in" && out.hole !== "stomach");
      nextFinish = null;
      ST.stats.loadsGiven++; ST.stats.mlGiven += ml;
      sceneAdd("loadsOut", 1); sceneAdd("mlOut", ml); sceneTouch(out.target, "");
      partnerHit(out.target, mode === "in" ? "you came in their " + holeWord(out.hole) : "you came on them", { mlOut: mode === "in" ? ml : 0 });
      statLog("You came " + (mode === "in" ? "in " + nameOf(out.target) + "'s " + holeWord(out.hole) : "on " + nameOf(out.target)) + ", " + amountSay(ml) + (plug ? " and plugged them" : ""));
      const mood = moodWith(out.target);
      if (peers.has(out.target)) send("load", { hole: out.hole, ml, kind: out.kind || "cum", mode, areas: [area], strap: !!out.strap, potent: out.potent !== false, name: nameOfC(C), plug }, out.target);   // they narrate the result
      else {
        const tgtC = charOf(out.target);
        const tgtPlugged = mode === "in" && !plug && out.hole !== "stomach" && tgtC && plugged(tgtC, out.hole);   // 0.34.34: their hole is already plugged → the load has nowhere to go
        const key = mode === "in" ? (out.strap ? "cum_in_strap" : dry ? "cum_in_dry" : tgtPlugged ? "cum_in_plug" : "cum_in") : "cum_on";
        say(line(mkey(key, mood), me(), { t: out.target, hole: out.hole, ml, area: areaWord(area), plug: tgtPlugged ? plugLabel(tgtC, out.hole) : "" }) + (plug ? " " + line("plug_after", me(), { t: out.target, hole: out.hole }) : ""));
      }
      said = true;
    } else if (hasPenis(C)) {
      const mood = moodWith(fk || (tb && tb[0]) || 0);
      // 0.34.29: nobody touched me and my hands are bound → the line must not claim I touched myself
      const boundSelf = !tb && !fk && !ruined && !restrictions(C).hands;
      const key = ruined ? "cum_ruined" : tb && /hand|mouth/.test(CLIMAX_BY[tb[1].id]) ? CLIMAX_BY[tb[1].id] : dry ? "cum_self_dry" : fk ? "cum_fucked_free" : plugged(C, "butt") ? "cum_self_plug" : boundSelf ? "cum_self_bound" : "cum_self";
      say(line(mkey(key, mood), me(), { t: fk || (tb && tb[0]), plug: plugLabel(C, "butt") })); said = true;
      leakMess("cum", ["tummy", "thighs"], clamp(ml / 150, 0.6, 2));
    }
  } else if (hasPenis(C) && c.cage) { say(line(fk ? "cum_fucked_cage" : plugged(C, "butt") ? "cum_cage_plug" : "cum_cage", me(), { t: fk, plug: plugLabel(C, "butt") })); leakMess("cum", ["thighs"], 0.6); said = true; }
  // pussy
  if (hasVagina(C) && S.squirt && !ruined) {
    const mouth = [...mouthOnMe.entries()].find(([mn, at]) => now() - at < 60000 && charOf(mn));
    const mood = moodWith(fk || (mouth && mouth[0]) || (tb && tb[0]) || 0);
    ST.stats.squirts++;
    if (mouth && !c.belt) {
      ST.stats.squirtFaces++; partnerHit(mouth[0], "you squirted in their face");
      if (peers.has(mouth[0])) send("splash", { areas: ["face"], kind: "cum", ml: S.squirtMl, name: nameOfC(C) }, mouth[0]);
      say(line("squirt_face", me(), { t: mouth[0] }));
    } else if (!said && tb && !c.belt && /tongue|fingers|fist|spank|nipples/.test(CLIMAX_BY[tb[1].id])) {
      say(line(CLIMAX_BY[tb[1].id], me(), { t: tb[0] })); leakMess("cum", ["thighs"], clamp((Number(S.squirtMl) || 60) / 80, 0.5, 1.5));
    } else { say(line(mkey(c.belt ? "squirt_belt" : plugged(C, "vulva") ? "squirt_plug" : fk ? "squirt_fucked" : "squirt", mood), me(), { t: fk, plug: plugLabel(C, "vulva") })); leakMess("cum", ["thighs"], clamp((Number(S.squirtMl) || 60) / 80, 0.5, 1.5)); }
  } else if (!said && tb && !hasPenis(C)) say(line(CLIMAX_BY[tb[1].id], me(), { t: tb[0] }));
  if (!ST.log.length || now() - ST.log[ST.log.length - 1][0] > 5000) statLog(ruined ? "Your orgasm was ruined" : "You came" + (fk ? " while " + nameOf(fk) + " was inside you" : tb ? " from " + nameOf(tb[0]) + "'s " + (ACTIONS.find((x) => x.id === tb[1].id) || {}).label : ""));
  ST.lastClimax = now();
  achCheck();
  save();
}
const areaWord = (a) => ({ face: "face", forehead: "forehead", chest: "chest", tummy: "belly", hair: "hair", thighs: "thighs", back: "back" })[a] || a;

// ── SOMEONE ELSE's climax ──
function onOtherClimax(mn) {
  const pin = lastIn.get(mn);
  if (scene && scene.who[mn]) sceneAdd("theirs", 1);
  if (!pin || now() - pin.at > 90000 || !pin.cum || !charOf(mn)) return;
  // if they run Playmates, wait for their "load" message; otherwise we work it out ourselves
  clearTimeout(pendingInfer.get(mn));
  pendingInfer.set(mn, setTimeout(() => {
    pendingInfer.delete(mn);
    const ml = pin.strap ? pin.ml : Number(S.partnerLoadMl) || Number(S.loadMl) || 120;
    handleLoad(mn, { hole: pin.hole, ml, kind: pin.kind || "cum", mode: "in", areas: [], strap: pin.strap, potent: pin.potent !== false }, true);
  }, peers.has(mn) ? 4000 : 1200));
}
const rateAt = new Map();
const rateOk = (from, type, ms) => { const k = type + ":" + from, t = now(); if (t - (rateAt.get(k) || 0) < ms) return false; rateAt.set(k, t); return true; };
const TOY_ACTS_OK = /^(?:inflate|deflate|squirt|buzz|thrust|pump|milk|empty|leak|climax)$/;
const cleanToys = (a) => (Array.isArray(a) ? a : []).slice(0, 12).filter((t) => t && typeof t === "object").map((t) => ({
  key: String(t.key || "").slice(0, 40), label: String(t.label || "").slice(0, 40),
  acts: (Array.isArray(t.acts) ? t.acts : []).map(String).filter((x) => TOY_ACTS_OK.test(x)).slice(0, 8) }));
const cleanAreas = (a) => (Array.isArray(a) ? a : []).filter((x) => typeof x === "string").map((x) => x.slice(0, 16)).slice(0, 4);
function handleLoad(from, m, inferred) {
  clearTimeout(pendingInfer.get(from)); pendingInfer.delete(from);
  if (!S.on) return;
  if (!rateOk(from, "load", 1500)) return;   // nobody cums that fast; stops message floods
  const maxMl = Math.max(10, Number(S.maxLoadMl) || 5000);
  const hole = HOLES.includes(m.hole) ? m.hole : "stomach", ml = clamp(Number(m.ml) || 100, 1, maxMl), kind = typeof m.kind === "string" ? m.kind.slice(0, 12) : "cum";
  const ok = allowed(from);
  let mode = m.mode === "on" ? "on" : "in";
  if (mode === "in" && (!ok || !S.allowInside)) mode = "on";
  if (mode === "on" && (!ok || !S.allowOn)) {
    // not allowed at all: they still came, we just don't change your body
    say(line(m.strap ? "cum_in_strap" : "cum_in", from, { t: me(), hole, ml }).replace(/inside|deep into|into/, "into"), { private: true });
    return;
  }
  partnerHit(from, mode === "in" ? "came in your " + holeWord(hole) : "came on you", { mlIn: mode === "in" ? ml : 0 });
  sceneTouch(from, "");
  if (mode === "in") { sceneAdd("loadsIn", 1); sceneAdd("mlIn", ml); } else sceneAdd("mlOn", ml);
  const mood = moodWith(from);
  statLog(nameOf(from) + (mode === "in" ? " came in your " + holeWord(hole) + ", " + amountSay(ml) : " came on you") + (m.strap ? " (strap-on)" : "") + (inferred ? "" : ""));
  // 0.34.31: "only my side" — don't narrate a partner's load unless they run Playmates (not inferred)
  // or the user opted in. The body, stats and scene updates below run either way.
  const speak = !inferred || S.narrateNoPM;
  if (mode === "in") {
    const wasPlugged = hole !== "stomach" && plugged(P(), hole);   // 0.34.34: hole already plugged before this load → the cum has nowhere to go (P(), not me() — plugged() compares against the character)
    const plug = !!m.plug && hole !== "stomach" && sealHole(hole, from);
    if (speak) {
      const cumIn = (wasPlugged && !plug ? line(mkey("cum_in_plug", mood), from, { t: me(), hole, ml, plug: plugLabel(P(), hole) }) : line(mkey(m.strap ? "cum_in_strap" : "cum_in", mood), from, { t: me(), hole, ml })) + (plug ? " " + line("plug_after", from, { t: me(), hole }) : "");
      // 0.34.27: BnB's Dispensary narrates its own line when breed-anywhere books this load. Snapshot its public
      // seed ledger and check again in a few seconds: if the count moved, BnB spoke, so we stay quiet (the body,
      // stats and scene still update either way). No Dispensary, breed-anywhere off, or partner not on your dose
      // ladder → the ledger doesn't move and the line is said as before, just after the check.
      const snap = kind === "cum" && S.bnbBreedLines !== "always" ? seedSnap() : null;
      if (snap) {
        const room0 = (W.ChatRoomData && W.ChatRoomData.Name) || "", key = from + ":" + now();
        bnbWait.set(key, setTimeout(() => {
          bnbWait.delete(key);
          if (!S.on || !inRoom() || ((W.ChatRoomData && W.ChatRoomData.Name) || "") !== room0) return;
          if (seedBooked(snap)) traceAdd({ name: "load", src: from, tgt: me() }, "BnB's Dispensary booked this load: its line narrates it, Playmates stays quiet");
          else say(cumIn);
        }, 4000));
      } else say(cumIn);
    }
    receiveInside(hole, ml, from, kind, { quiet: true, potent: m.potent !== false && (!m.strap || m.potent), sireName: nameOf(from) });
    if (plug) statLog(nameOf(from) + " plugged your " + holeWord(hole));
    achCheck();
  } else {
    const areas = cleanAreas(m.areas).length ? cleanAreas(m.areas) : ["tummy"];
    if (speak) say(line(mkey("cum_on", mood), from, { t: me(), area: areaWord(areas[0]) }));
    receiveOn(areas, ml, kind);
  }
  if (inferred) log("inferred load from", from);
}

// ── messages from other Playmates ──
function onMsg(m) {
  const from = m.from; if (!from || from === me()) return;
  const p = peers.get(from) || {};
  p.at = now(); p.name = nameOf(from); peers.set(from, p);
  switch (m.t) {
    case "hello": Object.assign(p, { ver: String(m.ver || "").slice(0, 16), toys: cleanToys(m.toys), stage: clamp(m.stage | 0, 0, 4), cups: clamp(m.cups | 0, 0, 8), preg: !!m.preg, pet: cleanPet(m.pet), tet: cleanTet(m.tet), rc: cleanRc(m.rc),
        ana: m.ana && typeof m.ana === "object" ? { o: ["auto", "pussy", "cock", "both"].includes(m.ana.o) ? m.ana.o : "auto", b: ["auto", "yes", "no"].includes(m.ana.b) ? m.ana.b : "auto" } : null,
        sum: typeof m.sum === "string" ? m.sum.slice(0, 400) : "" });
      // 0.34.32: a hello reveals the partner's current mood. Adopt it only when it's news — re-adopting on every hello
      // used to re-stamp it, so a partner with a fast clock kept winning the mood even after I changed mine. A partner
      // who never picked (moodAt 0 = still on the default) is adopted without a stamp and without a moodAt, so it can't
      // out-rank my pick on either comparison; `moodAt` is read as a "did they ever pick" flag here, never as a time.
      { const rev = MOODS.includes(m.mood) ? m.mood : null;
        if (rev && rev !== p.mood) {
          const picked = Number(m.moodAt) > 0 || !!p.moodSeq;
          p.mood = rev;
          p.moodAt = picked ? Math.min(now(), Number(m.moodAt) || now()) : 0;
          if (picked) p.moodSeq = moodStamp();
        } }
      anaCache.delete(from); try { klockPeer(from); } catch (e) { /* lock state resync is optional */ } try { plockPeer(); } catch (e) { /* padlock list resync is optional */ } if (m.ask) helloSoon(true); refreshPage(); break;
    case "load": handleLoad(from, m, false); break;
    case "mood": if (MOODS.includes(m.mood) && rateOk(from, "mood", 1000)) { p.mood = m.mood; p.moodSeq = moodStamp(); p.moodAt = now(); if (scene && scene.who[from]) local(nameOf(from) + " set the mood: " + MOOD_NAME[m.mood] + "."); refreshPage(); } break;
    case "splash": if (allowed(from) && S.allowOn && rateOk(from, "splash", 1500)) { const ar = cleanAreas(m.areas); receiveOn(ar.length ? ar : ["face"], clamp(Number(m.ml) || 100, 1, Math.max(10, Number(S.maxLoadMl) || 5000)), typeof m.kind === "string" ? m.kind.slice(0, 12) : "cum"); } break;
    case "wash": {
      if (!rateOk(from, "wash", 3000)) break;
      if (!S.allowWash || !allowed(from)) { send("toyNo", { why: "wash" }, from); local(nameOf(from) + " tried to wash you (not allowed by your settings)."); break; }
      washBody(m.mode === "rinse" ? "rinse" : "wash", from); break;
    }
    case "toy": {
      if (!rateOk(from, "toy", 1000)) break;
      const ty = myToys().find((x) => x.key === m.key) || myToys().find((x) => toyActs(x).includes(m.act));
      if (!ty) { send("toyNo", { why: "none" }, from); break; }
      { const why = remoteCan(from, ty, String(m.act)); if (why) { send("toyNo", { why }, from); local(nameOf(from) + " tried to use your " + ty.label + " (" + (RC_WHY[why] || "not allowed") + ")."); break; } }
      if (!toyAct(ty, String(m.act), from)) send("toyNo", { why: "cant" }, from);
      break;
    }
    case "petHi": petMsg(m, from); break;
    case "arcade": if (rateOk(from, "arcade", 250)) onArcadeMsg(m, from); break;
    case "kReq": case "kAck": case "kOpen": case "kAdd": case "kSub": case "kHide": case "kGear": case "kRule": case "kDeputy": case "kPin": case "kEvt": case "kState": case "kLost": case "kRestore": klockMsg(m, from); break;
    case "plset": if (rateOk(from, "plset", 600)) plsetMsg(m, from); break;
    case "plopen": if (rateOk(from, "plopen", 600)) plopenMsg(m, from); break;
    case "plock": if (rateOk(from, "plock", 800)) plockMsg(m, from); break;
    case "plno": if (rateOk(from, "plno", 400)) plnoMsg(m, from); break;
    case "plalert": if (rateOk(from, "plalert", 1000)) plalertMsg(m, from); break;
    case "msgRead": if (rateOk(from, "msgRead", 300)) msgReadIn(from, Number(m.id) || 0); break;
    case "rcAsk": case "rcAnswer": case "rcLockReq": case "rcLockAck": case "rcSet": case "rcRelease": case "rcResetOk": case "rcEnd": remoteMsg(m, from); break;
    case "toyNo": local("Couldn't: " + (Object.assign({ none: "they have no toy that does that", cant: "the toy can't do that right now", wash: "their settings don't let you wash them" }, RC_WHY)[m.why] || "no")); break;
  }
}
let helloT = null, lastHello = 0;
function helloSoon(force) {
  clearTimeout(helloT);
  helloT = setTimeout(() => hello(false), force ? 300 + Math.random() * 1200 : 2500);
}
function hello(ask) {
  if (!inRoom() || !S.on) return;
  lastHello = now();
  send("hello", { ver: VERSION, ask: !!ask, stage: ourBellyStage(), cups: ourCups(), preg: !!ST.preg && pregStage() >= 1,
    ana: { o: S.anatomy || "auto", b: S.breasts || "auto" }, sum: S.shareStats ? statSummary() : null, mood: S.mood, moodAt: Number(S.moodAt) || 0,
    rc: rcSummary(), pet: petSummary(), tet: tetSummary(), toys: myToys().map((t) => ({ key: t.key, label: t.label, acts: toyActs(t) })) });
  try { plockSend(true); } catch (e) { /* the lock list is optional */ }
}

export function setLastOut(v) { lastOut = v; }
export function setNextFinish(v) { nextFinish = v; }

export { peers, lastOut, lastIn, mouthOnMe, pendingInfer, bnbWait, nextFinish, PEN_HOLE, CUM_TOY, PEN_ASSETS, PEN_WORD, dictGet, dictTag, activityFacts, penOf, fuckNext, actSeen, actRoughNext, fuckedNow, actText, bodyKey, sceneStats, due, fuckGap, penLines, onActivity, onActivityBody, pentUpX, CLIMAX_BY, touchedBy, onMyClimax, areaWord, onOtherClimax, rateAt, rateOk, TOY_ACTS_OK, cleanToys, cleanAreas, handleLoad, onMsg, helloT, lastHello, helloSoon, hello };

