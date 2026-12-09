import { MIN, clamp, now } from "../core/00-core.js";
import { S, ST, freshStats } from "../core/01-settings.js";
import { P, amountSay, anaWord, anatomy, arousal, chastity, holeWord, plugItem, plugLabel, plugged, pronouns } from "../game/02-game-helpers.js";
import { airTotal, bellyCap, bellyFrac, lactating, liquidTotal, milkCap, ourBellyStage, ourCups, pregProgress } from "../physical/05-body.js";
import { gapeLabel, ourAssStep } from "../physical/08-stretch-and-clock.js";
import { pentUpX } from "../physical/09-room.js";
import { drawnMessCount } from "../physical/10-washing.js";
import { bridgeStageOut } from "../game/11-bridge.js";
import { ROWS, esc, meter, rowHtml } from "./14-page.js";
import { MOODS, MOOD_NAME, moodWith } from "../advanced/16-moods-actions.js";
import { SORE_NAME, SORE_SPOTS, ballsEta, ballsLevel, loadFactor, sealed, soreOf, soreWord } from "../advanced/17-sore-balls-finish.js";
import { ACH, achCount, scene } from "../advanced/18-scene-achievements.js";

// ── STATS PAGE (0.6.0): everything Playmates tracks, one card per body part; cards for parts you don't have are hidden ──
const dur = (ms) => { const m = Math.round((Number(ms) || 0) / MIN); return m < 60 ? m + " min" : m < 1440 ? (m / 60).toFixed(1).replace(/\.0$/, "") + " h" : (m / 1440).toFixed(1).replace(/\.0$/, "") + " days"; };
const ago = (t) => { const s = Math.max(0, (now() - t) / 1000); return s < 90 ? "just now" : s < 5400 ? Math.round(s / 60) + " min ago" : s < 129600 ? Math.round(s / 3600) + " h ago" : Math.round(s / 86400) + " days ago"; };
const wetness = () => { const A = arousal(); return A ? clamp((Number(A.Progress) || 0) / 100, 0, 1) : 0; };
const AREA_NAME = { face: "face", forehead: "forehead", chest: "chest", tummy: "belly", hair: "hair", thighs: "thighs", back: "back" };
// a stat line: label · · · · value, with an optional note under it
function statRow(label, value, sub) { return `<div class="pm-srow"><div class="pm-sl"><b>${esc(label)}</b><u></u><span>${esc(value)}</span></div>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`; }
// a card; `reset` (or the first word of the title) names it, so pages can pick which cards they show
function statCard(title, inner, reset) {
  const id = reset || String(title).toLowerCase().split(/[^a-z]/)[0];
  return `<div class="pm-card" data-card="${esc(id)}"><h3>${esc(title)}${reset ? `<button class="pm-b sm" style="margin-left:auto" data-reset="${reset}" aria-label="Reset ${esc(title)}">reset</button>` : ""}</h3>${inner}</div>`;
}
function holeStatsHtml(h, hs) {
  const g = ST.gape[h], s = ST.stats;
  return (g ? meter(g.open / 10, g.open > g.trained + 0.5 ? "over" : "") + statRow("Stretch now", g.open.toFixed(1) + " / 10 · " + gapeLabel(g.open)) + statRow("Trained size", g.trained.toFixed(1) + " · " + gapeLabel(g.trained), "Your usual size; use pushes it up, rest brings it back.") : "") +
    statRow("Times used", String(s.uses[hs] || 0), "Scenes: a new one starts after 3 minutes with nothing from that person.") +
    statRow("Biggest taken", s.biggest[hs] ? s.biggest[hs].toFixed(0) + " / 10" : "-") +
    (h !== "stomach" ? statRow("Holding now", amountSay(ST.belly[h].ml) + (plugged(P(), h) ? " · plugged" : "")) : statRow("Swallowed", amountSay(s.swallowed), "Everything that went down your throat."));
}
// only: card names to show (all when left out) · bare: just the cards, without the grid around them
function statsHtml(only, bare) {
  const C = P(), a = anatomy(C), s = ST.stats, cg = chastity(C), pr = pronouns(C), f = bellyFrac(), mc = milkCap();
  const cards = [];
  cards.push(statCard("Body", statRow("Body", anaWord(a), "From " + a.source + (a.source === "setting" ? "" : ". Change it below if it's wrong.")) +
    statRow("Pronouns", pr.he + "/" + pr.him) +
    statRow("Chastity", cg.cage ? "caged" + (cg.belt ? " + belt" : "") : cg.belt ? "belted" : "free") +
    statRow("Plugs in", ["butt", "vulva"].filter((h) => plugItem(C, h) && (h === "butt" || a.pussy)).map((h) => holeWord(h) + " (" + plugLabel(C, h) + ")").join(", ") || "none") +
    statRow("Arousal", arousal() ? Math.round(wetness() * 100) + "%" : "meter off") +
    statRow("Orgasms", s.orgasms + (s.ruined ? " · " + s.ruined + " ruined" : ""), ST.lastClimax ? "Last " + ago(ST.lastClimax) : "None yet") +
    statRow("Time caged / belted / plugged", dur(s.ms.cage) + " / " + dur(s.ms.belt) + " / " + dur(s.ms.plug)) +
    ROWS.body.map(rowHtml).join(""), "body"));
  cards.push(statCard("Belly", meter(f, f > 1 ? "over" : "") +
    statRow("Fullness", Math.round(f * 100) + "% · stage " + ourBellyStage() + " of 4", amountSay(liquidTotal() + airTotal()) + " of " + amountSay(bellyCap())) +
    statRow("Inside", (a.pussy ? "pussy " + amountSay(ST.belly.vulva.ml) + " · " : "") + "ass " + amountSay(ST.belly.butt.ml) + " · stomach " + amountSay(ST.belly.stomach.ml) + (airTotal() ? " · toys " + amountSay(airTotal()) : "")) +
    statRow("Stretched", "+" + amountSay(ST.stretch), "Extra room earned by overfilling.") +
    statRow("Loads taken", s.loadsIn + " · " + amountSay(s.mlTaken)) + statRow("Overfills", String(s.overfills)) +
    statRow("Sent to BnB", "belly stage " + bridgeStageOut()), "belly"));
  cards.push(statCard("Ass", holeStatsHtml("butt", "butt") + statRow("Ass size sent to BnB", ourAssStep() + " / 3", "BnB's drawn body doesn't show ass size yet."), "butt"));
  if (a.pussy) cards.push(statCard("Pussy", holeStatsHtml("vulva", "vulva") + statRow("Wetness", Math.round(wetness() * 100) + "%") + statRow("Squirts", s.squirts + (s.squirtFaces ? " · " + s.squirtFaces + " in someone's face" : "")), "vulva"));
  cards.push(statCard("Throat", holeStatsHtml("stomach", "throat"), "throat"));
  if (a.cock) cards.push(statCard("Cock", statRow("State", cg.cage ? "locked in a cage" : "free") +
    statRow("Loads given", s.loadsGiven + " · " + amountSay(s.mlGiven)) +
    statRow("People fucked / pegged / toyed", s.fucked + " / " + s.pegged + " / " + s.toyed, "Scenes you started.") +
    statRow("Load size", amountSay(Math.round((Number(S.loadMl) || 120) * pentUpX())), "Your setting × pent-up right now."), "cock"));
  else if (s.pegged || s.toyed) cards.push(statCard("Giving", statRow("People pegged / toyed", s.pegged + " / " + s.toyed), "cock"));
  if (a.cock) cards.push(statCard("Balls", meter(ballsLevel(), "milk") +
    statRow("Full", S.ballsOn ? Math.round(ballsLevel() * 100) + "%" : "always (setting off)", S.ballsOn ? (ballsEta() ? "Full again in " + dur(ballsEta()) + "." : "Ready.") + " Cumming empties them; empty balls give " + Math.round(loadFactor(0) * 100) + "% of a load." : "Giving tab → Balls that refill.") +
    statRow("Next load", amountSay(Math.round((Number(S.loadMl) || 120) * pentUpX() * loadFactor(ballsLevel()))), "Load size × pent-up ×" + pentUpX().toFixed(2) + " × balls.") +
    statRow("Pent-up", "×" + pentUpX().toFixed(2), "Grows with time since you last came.") + (s.milkedCumTimes ? statRow("Milked by a machine", amountSay(s.milkedCum) + " · " + s.milkedCumTimes + " times") : ""), ""));
  if (a.breasts || ST.breast.milk > 0) cards.push(statCard("Breasts", meter(ST.breast.milk / mc, "milk") +
    statRow("Milk", amountSay(ST.breast.milk) + " / " + amountSay(mc) + (lactating() ? " · lactating" : "")) +
    statRow("Cups added", "+" + ourCups() + " (stretch +" + ST.breast.stretchCups.toFixed(1) + ")") +
    statRow("Milked", amountSay(s.milked) + " · " + s.milkedTimes + " times"), "breasts"));
  if (a.pussy || s.bred || s.births) cards.push(statCard("Breeding", (ST.preg ? meter(pregProgress(), "preg") + statRow("Pregnant", "by " + ST.preg.sireName + " · " + Math.round(pregProgress() * 100) + "%", "Due " + new Date(ST.preg.due).toLocaleString() + (ST.preg.n > 1 ? " · " + ST.preg.n + " babies" : "")) : statRow("Pregnant", "no", S.allowBreed && S.fertile && !S.contraception ? "Fertile" : "Not breedable (Consent / Breeding tabs)")) +
    statRow("Times bred / births", s.bred + " / " + s.births), "breed"));
  if (S.soreOn) cards.push(statCard("Soreness", SORE_SPOTS.filter((k) => k !== "vulva" || a.pussy).map((k) => meter(soreOf(k) / 10, soreOf(k) >= 8 ? "over" : "") + statRow(SORE_NAME[k].charAt(0).toUpperCase() + SORE_NAME[k].slice(1), soreOf(k).toFixed(1) + " / 10 · " + soreWord(soreOf(k)))).join("") +
    statRow("Aftercare", now() < (ST.careUntil || 0) ? "healing 3× faster for " + dur(ST.careUntil - now()) : "-", "Got " + (s.aftercareGot || 0) + " · gave " + (s.aftercareGiven || 0) + ". Petting, hugs and kisses after a scene."), "sore"));
  cards.push(statCard("Touching", statRow("Fisted / fingered", (s.fisted || 0) + " / " + (s.fingered || 0)) + statRow("Licked / sucked", String(s.licked || 0)) +
    statRow("Spanked", String(s.spanked || 0)) + statRow("Belly rubs & pokes", String(s.bellyRubs || 0), "When your belly was full or pregnant.") +
    statRow("Mood", MOOD_NAME[moodWith(0)] || "Dirty", "Narration tab or /pm mood.") + `<div style="display:flex;gap:6px;margin-top:6px">${MOODS.map((m) => `<button class="pm-b sm" data-mood="${m}" ${moodWith(0) === m ? 'style="background:#5a2f4d"' : ""}>${MOOD_NAME[m]}</button>`).join("")}</div>`, "touch"));
  const sealedNow = ["butt", "vulva"].filter(sealed);
  cards.push(statCard("Scenes", statRow("Scenes", String(s.scenes || 0), "A scene ends after " + (Number(S.sceneIdle) || 8) + " min with nothing happening.") +
    statRow("Most taken in one scene", amountSay(s.bestSceneMl || 0)) +
    (scene ? statRow("Now", "with " + Object.values(scene.who).join(", ") + " · " + dur(now() - scene.start)) : "") +
    (sealedNow.length ? statRow("Plugged by a partner", sealedNow.map((h) => holeWord(h) + " (" + ST.seal[h].by + ", " + dur(ST.seal[h].until - now()) + " left)").join(", "), "/pm unplug takes it out.") : "") +
    (ST.lastRecap ? `<div class="pm-muted" style="margin-top:6px">Last: ${esc(ST.lastRecap.text)} <i>(${esc(ago(ST.lastRecap.at))})</i></div>` : `<div class="pm-muted">No scene recap yet.</div>`), "scenes"));
  cards.push(statCard("Achievements · " + achCount() + " / " + ACH.length, `<div style="display:flex;flex-wrap:wrap;gap:4px">${ACH.map(([id, t, how]) => `<span class="pm-tag" title="${esc(how)}" style="${ST.ach[id] ? "" : "opacity:.35;background:#2a1f29"}">${ST.ach[id] ? "🏆 " : ""}${esc(t)}</span>`).join("")}</div><div class="pm-muted" style="margin-top:6px">Hover one to see how to get it. /pm ach lists them.</div>`, "ach"));
  const areas = Object.entries(s.byArea).sort((x, y) => y[1] - x[1]).map(([k, v]) => (AREA_NAME[k] || k) + " " + v).join(", ");
  cards.push(statCard("Mess & wash", statRow("Loads on you", s.loadsOn + " · " + amountSay(s.mlOn), areas || "No areas yet") +
    statRow("Drawn messes on you now", String(drawnMessCount())) + statRow("Washes", s.washes + (s.washedBy ? " · " + s.washedBy + " by someone else" : "")), "mess"));
  const pl = Object.entries(ST.partners).sort((x, y) => y[1].n - x[1].n).slice(0, 6);
  cards.push(statCard("Partners", (pl.length ? pl.map(([mn, p]) => statRow(p.name + " #" + mn, p.n + "×", "Last: " + p.what + ", " + ago(p.last))).join("") : `<div class="pm-muted">Nobody yet.</div>`) + `<div class="pm-muted" style="margin-top:6px">Full cards on the <b>Partners</b> tab.</div>`, "partners"));
  cards.push(statCard("History", ST.log.length ? ST.log.slice().reverse().map(([t, x]) => statRow(x, ago(t))).join("") : `<div class="pm-muted">Nothing yet. Things that happen to you show up here.</div>`, "log"));
  if (only) { const picked = cards.filter((c) => only.includes((/data-card="([^"]*)"/.exec(c) || [])[1])); return bare ? picked.join("") : `<div class="pm-sgrid">${picked.join("")}</div>`; }
  return `<div class="pm-muted" style="margin:0 0 10px">Counting since ${new Date(s.since || now()).toLocaleDateString()}. <code>/pm stats</code> prints a short version in chat.</div><div class="pm-sgrid">${cards.join("")}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="pm-b red" data-do="resetStats">Reset all stats</button></div>`;
}
function resetCard(k) {
  const s = ST.stats, f = freshStats();
  if (k === "body") { s.orgasms = 0; s.ruined = 0; s.ms = f.ms; }
  else if (k === "belly") { s.loadsIn = 0; s.mlTaken = 0; s.overfills = 0; }
  else if (k === "butt" || k === "vulva" || k === "throat") { s.uses[k] = 0; s.biggest[k] = 0; if (k === "throat") s.swallowed = 0; if (k === "vulva") { s.squirts = 0; s.squirtFaces = 0; } }
  else if (k === "cock") { s.loadsGiven = 0; s.mlGiven = 0; s.fucked = 0; s.pegged = 0; s.toyed = 0; s.milkedCum = 0; s.milkedCumTimes = 0; }
  else if (k === "breasts") { s.milked = 0; s.milkedTimes = 0; }
  else if (k === "breed") { s.bred = 0; s.births = 0; }
  else if (k === "mess") { s.loadsOn = 0; s.mlOn = 0; s.byArea = {}; s.washes = 0; s.washedBy = 0; }
  else if (k === "partners") { ST.partners = {}; ST.met = []; }
  else if (k === "sore") { for (const x of SORE_SPOTS) ST.sore[x] = 0; ST.careUntil = 0; s.aftercareGot = 0; s.aftercareGiven = 0; }
  else if (k === "touch") { s.fisted = 0; s.fingered = 0; s.licked = 0; s.spanked = 0; s.bellyRubs = 0; }
  else if (k === "scenes") { s.scenes = 0; s.bestSceneMl = 0; ST.lastRecap = null; ST.recaps = []; }
  else if (k === "ach") { ST.ach = {}; ST.moodsUsed = []; ST.dryOnce = false; }
  else if (k === "log") ST.log = [];
}
// one line for others (Room tab, when "Share my stats" is on) and a few for /pm stats
function statSummary() {
  const s = ST.stats, a = anatomy(P());
  return [anaWord(a), "belly " + Math.round(bellyFrac() * 100) + "%", "ass used " + s.uses.butt + "×", a.pussy ? "pussy used " + s.uses.vulva + "×" : "", "throat " + s.uses.throat + "×",
    s.loadsIn ? s.loadsIn + " loads taken" : "", a.cock && s.loadsGiven ? s.loadsGiven + " loads given" : "", ST.preg ? "pregnant" : "", s.births ? s.births + " births" : ""].filter(Boolean).join(" · ");
}
function statsText() {
  const s = ST.stats, a = anatomy(P());
  return ["Body: " + anaWord(a) + " (from " + a.source + ")",
    "Belly " + Math.round(bellyFrac() * 100) + "% (stage " + ourBellyStage() + ") · loads taken " + s.loadsIn + " (" + amountSay(s.mlTaken) + ") · swallowed " + amountSay(s.swallowed) + " · overfills " + s.overfills,
    "Ass: used " + s.uses.butt + "×, biggest " + (s.biggest.butt || "-") + ", trained " + ST.gape.butt.trained.toFixed(1) + (a.pussy ? " · Pussy: used " + s.uses.vulva + "×, biggest " + (s.biggest.vulva || "-") + ", squirts " + s.squirts : "") + " · Throat: used " + s.uses.throat + "×",
    (a.cock ? "Cock: " + s.loadsGiven + " loads given (" + amountSay(s.mlGiven) + ") · " : "") + "fucked/pegged/toyed " + s.fucked + "/" + s.pegged + "/" + s.toyed + " · orgasms " + s.orgasms + (s.ruined ? " (" + s.ruined + " ruined)" : ""),
    "Breasts: " + amountSay(ST.breast.milk) + " milk, milked " + amountSay(s.milked) + " · bred " + s.bred + ", births " + s.births + " · loads on you " + s.loadsOn + " · washes " + s.washes,
    "Sore: " + SORE_SPOTS.map((k) => SORE_NAME[k] + " " + soreOf(k).toFixed(0)).join(", ") + " · scenes " + (s.scenes || 0) + " · achievements " + achCount() + "/" + ACH.length + " · mood " + MOOD_NAME[moodWith(0)],
    "Caged " + dur(s.ms.cage) + " · belted " + dur(s.ms.belt) + " · plugged " + dur(s.ms.plug) + " · the full list is under All stats in the settings window"].join("\n");
}

export { dur, ago, wetness, AREA_NAME, statRow, statCard, holeStatsHtml, statsHtml, resetCard, statSummary, statsText };
