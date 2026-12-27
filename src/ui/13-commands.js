import { VERSION, W, now } from "../core/00-core.js";
import { S, ST, keyBlocks, save } from "../core/01-settings.js";
import { P, amountSay, anaCache, anaWord, anatomy, charOf, chastity, craftText, gameFlat, gamePenis, gameVagina, hasVagina, inRoom, me, nameOfC, plugged, restrictions, room } from "../game/02-game-helpers.js";
import { ERRS, TRACE, hookState, local, send, setTraceLive, traceFmt, traceLive } from "../interaction/03-talking.js";
import { HOLES, airTotal, bellyCap, bellyFrac, lactating, liquidTotal, milkCap, ourBellyStage, ourCups, pregProgress, scaleHole } from "../physical/05-body.js";
import { myToys, toyAct, toyActs, toyFromItem } from "../physical/06-toys.js";
import { gapeClose, gapeStatus } from "../physical/08-stretch-and-clock.js";
import { helloSoon, lastIn, peers, setLastOut, setNextFinish } from "../physical/09-room.js";
import { STAIN_SLOT, drawnMessCount, lockedItem, messKeys, messLen, stainItems, washBody } from "../physical/10-washing.js";
import { bridge, bridgeGrowOut, bridgeNudge, bridgeStageOut, companionHere, realDispensary, realGrow, realStage } from "../game/11-bridge.js";
import { sdk } from "../game/12-hooks.js";
import { openPage, refreshPage } from "./14-page.js";
import { openRemote, remotePause } from "../communication/22-remote.js";
import { openPhone } from "../communication/23-phone.js";
import { updateCheck, updateStatus } from "../management/27-update.js";
import { itemCmd } from "../game/29-items.js";
import { ago, statsText } from "./15-stats-page.js";
import { ACTIONS, MOOD_NAME, moodWith, setMood } from "../advanced/16-moods-actions.js";
import { LINES } from "../interaction/04-lines.js";
import { SORE_NAME, SORE_SPOTS, finishPick, sealed, soreOf, soreWord, unseal } from "../advanced/17-sore-balls-finish.js";
import { ACH, achCount, recapText, scene, setScene } from "../advanced/18-scene-achievements.js";
import { klockSafeword } from "../physical/31-chastity.js";
import { safetyOk, safetyPause } from "../management/35-safety.js";
import { backupDownload } from "../management/36-backup.js";
import { selftestText } from "../management/37-selftest.js";
import { irlStop } from "../communication/33-irl.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  COMMANDS: /pm
// ════════════════════════════════════════════════════════════════════════════════════════════════
function findChar(q) {
  q = String(q || "").trim().toLowerCase(); if (!q) return null;
  if (q === "me" || q === "self") return P();
  const n = Number(q); if (n) return charOf(n);
  return room().find((c) => c && (String(c.Nickname || "").toLowerCase() === q || String(c.Name || "").toLowerCase() === q)) ||
    room().find((c) => c && (String(c.Nickname || "").toLowerCase().startsWith(q) || String(c.Name || "").toLowerCase().startsWith(q))) || null;
}
function statusText() {
  const b = ST.belly;
  return "Belly: " + amountSay(liquidTotal()) + (airTotal() ? " + " + amountSay(airTotal()) + " toy" : "") + " of " + amountSay(bellyCap()) + " (" + Math.round(bellyFrac() * 100) + "%, stage " + ourBellyStage() + ")" +
    " · pussy " + amountSay(b.vulva.ml) + ", ass " + amountSay(b.butt.ml) + ", stomach " + amountSay(b.stomach.ml) +
    "\nBreasts: " + amountSay(ST.breast.milk) + " milk of " + amountSay(milkCap()) + (lactating() ? " (lactating)" : "") + ", +" + ourCups() + " cups" +
    "\n" + (ST.preg ? "Pregnant by " + ST.preg.sireName + ": " + Math.round(pregProgress() * 100) + "%" : "Not pregnant") + (S.allowBreed ? "" : " (breeding off)") +
    "\nStretch: +" + amountSay(ST.stretch) + " belly, +" + ST.breast.stretchCups.toFixed(1) + " cups" + (S.gapeOn ? gapeStatus() : "");
}
function debugText() {
  const C = P(), out = [], c = chastity(C);
  out.push("Cage: " + (c.cage ? "yes" : "no") + " · belt: " + (c.belt ? "yes" : "no") + " · pussy plugged: " + plugged(C, "vulva") + " · ass plugged: " + plugged(C, "butt") + " · body: " + anaWord(anatomy(C)) + " (from " + anatomy(C).source + "; game says penis " + gamePenis(C) + ", vagina " + gameVagina(C) + ", flat " + gameFlat(C) + ")");
  let n = 0;
  for (const it of (C.Appearance || [])) {
    if (!it || !it.Craft || !it.Asset) continue; n++;
    const t = craftText(it), ty = toyFromItem(it);
    out.push("• " + it.Asset.Group.Name + " / " + it.Asset.Name + " read as: \"" + t.slice(0, 160) + "\" → " + (ty ? "TOY: " + Object.keys(ty.a).join(", ") + " · " + amountSay(ty.ml) + " of " + ty.kind + " · max " + amountSay(ty.max) + " · power " + ty.power : "no Playmates keywords matched"));
  }
  if (!n) out.push("No crafted items are worn. Playmates only reads items made in the Crafting screen; normal items have no keywords.");
  out.push("Running v" + VERSION + (W.BnBPlaymatesLoader ? " (auto-updating, from " + W.BnBPlaymatesLoader.from + ")" : " (installed copy)") + " · master switch " + (S.on ? "on" : "OFF") + " · in a chat room: " + inRoom() + " · narration: " + S.narrate + " · belly stage " + ourBellyStage() + " (" + amountSay(liquidTotal()) + " of " + amountSay(bellyCap()) + ") · auto toys about every " + (Number(S.autoEvery) || 3) + " min");
  out.push("Skin slots: " + ((C.Appearance || []).filter((it) => it && it.Asset && it.Asset.Group && (STAIN_SLOT.test(it.Asset.Group.Name) || it.Asset.Group.Name === "ClothAccessory")).map((it) => it.Asset.Group.Name + "/" + it.Asset.Name + (lockedItem(it) ? " (locked)" : "")).join(", ") || "empty"));
  out.push("Companion saved messes: " + messKeys().map((k) => k + " = " + messLen(k)).join(", ") + " · Companion mess drawing loaded: " + (typeof W.__farmMessSpots === "function"));
  out.push("Stains: game splatters " + stainItems(C, false).length + ", body writing " + stainItems(C, true).filter((it) => it.Asset.Name === "BodyWritings").length + ", Companion drawn messes saved " + drawnMessCount());
  out.push("BnB: Companion " + (companionHere() ? "found" : "not found") + ", Dispensary " + (realDispensary() ? "found v" + (bridge.real.version || "?") : "not found"));
  out.push("Hooks: mod SDK " + (sdk ? "yes" : "no (direct patch)") + " · room messages " + (hookState.room ? "hooked" : "NOT hooked") + " · orgasm " + (hookState.orgasm ? "hooked" : "NOT hooked") + " · trace entries " + TRACE.length + " (/pm trace)");
  out.push(ERRS.length ? "Last errors:\n  " + ERRS.join("\n  ") : "Errors this session: none");
  return out.join("\n");
}
function bridgeText() {
  const d = Object.getOwnPropertyDescriptor(W, "FarmhandDispensary"), held = !!(d && d.get && d.get.__bnbpm);
  const rg = realGrow(), og = bridgeGrowOut();
  return ["Companion: " + (companionHere() ? "found" : "not found") + " · Dispensary: " + (realDispensary() ? "found v" + (bridge.real.version || "?") : "not found (stand-in used)"),
    "Slot window.FarmhandDispensary: " + (held ? "held by Playmates" : "NOT held (something else took it; it is re-taken every 5 s)") + " · feed " + (S.on && S.companionFeed ? "on" : "OFF") + " · stack " + S.bridgeStack,
    "Belly stage: ours " + ourBellyStage() + ", Dispensary " + realStage() + " → sent " + bridgeStageOut(),
    "Cups: ours +" + ourCups() + ", Dispensary +" + (Number(rg.cup) || 0) + " → sent +" + og.cup + " · ass step sent " + og.ass].join("\n");
}
// 0.34.29: what Playmates thinks about everyone's restraints (narration uses it to avoid claiming self-touch)
function boundText() {
  const one = (C) => { const r = restrictions(C); return nameOfC(C) + ": hands " + (r.hands ? "free" : "BOUND") + ", mouth " + (r.mouth ? "free" : "GAGGED") + (r.pose ? ", pose " + r.pose : "") + (r.why.length ? " (" + r.why.join(", ") + ")" : ""); };
  const rows = [one(P())];
  for (const c of room()) if (c && c !== P()) { const r = restrictions(c); if (!r.hands || !r.mouth || r.pose) rows.push(one(c)); }
  rows.push("Read from worn items (names, craft text, effects) and poses — best effort, because item names differ between asset packs. Bound lines only change narration about your own hands; they never block game actions. If your bindings are not detected, put them on and run /pm bound again, then tell me the item names.");
  return rows.join("\n");
}
function commands() {
  if (typeof W.CommandCombine !== "function") return;
  W.CommandCombine([{
    Tag: "pm",
    Description: "[status | stats | actions | bound | mood [sweet|dirty|rough] | recap | ach | plug | unplug | sore | body [auto|pussy|cock|both] | page | phone | arcade | pet | key | tetris | item | update | remote | safeword | out [area] | in | toy <who> <inflate|deflate|squirt|buzz|thrust|pump> | toys | milk | wash [who] | rinse [who] | trace | debug | bridge]: BnB Playmates",
    Action: (args) => {
      const a = String(args || "").trim(), lw = a.toLowerCase();
      let m;
      if (!a || lw === "status") { local(statusText()); return; }
      if (lw === "actions") { const rows = ACTIONS.map((x) => `${x.label}: ${Array.isArray(LINES[x.key]) ? LINES[x.key].length : 0} narration lines`); local(`🎭 Action coverage (${ACTIONS.length} recognized game actions)\n${rows.join("\n")}\nThis counts configured narration variants. Bondage Club item names can vary by asset; run /pm trace while trying an action to confirm what this client detects.`); return; }
      if (/^(?:bound|restraints?)$/.test(lw)) { local(boundText()); return; }
      if (/^(page|settings|open)$/.test(lw)) { openPage(); return; }
      if (lw === "remote") { openRemote(); return; }
      if (lw === "phone") { openPhone("home"); return; }
      if (lw === "arcade") { openPhone("arcade"); return; }
      if (lw === "pet") { openPhone("pet"); return; }
      if (lw === "key") { openPhone("key"); return; }
      if (lw === "tetris") { openPhone("tetris"); return; }
      if (lw === "update" || lw === "updates") { local("Checking GitHub for a newer version…"); updateCheck(true).then(() => local(updateStatus())); return; }
      if (/^items?(?:\s|$)/.test(lw)) { itemCmd(a.replace(/^items?\s*/i, "")); return; }
      if (/^(safeword|safe|red|reset)$/.test(lw)) { safeword(); return; }
      if (lw === "ok") { safetyOk(); return; }
      if (lw === "pause") { safetyPause("pause"); return; }
      if (lw === "selftest") { for (const l of selftestText()) local(l, /^✗/.test(l) ? "#ff9a9a" : undefined); return; }
      if ((m = /^export(?:\s+(backup))?$/.exec(lw))) { backupDownload(m[1] || "setup"); return; }
      if ((m = /^out(?:\s+(face|forehead|chest|tummy|belly|hair|thighs|back))?$/.exec(lw))) { setNextFinish({ mode: "on", area: m[1] === "belly" ? "tummy" : m[1] || null }); local("Next time you finish, you'll pull out" + (m[1] ? " onto their " + m[1] : "") + "."); return; }
      if (lw === "in") { setNextFinish({ mode: "in" }); local("Next time you finish, it's going inside."); return; }
      if (/^(?:in\s+plug|plug)$/.test(lw)) { finishPick("plug"); return; }
      if (lw === "unplug") { const had = sealed("vulva") || sealed("butt"); unseal(); local(had ? "The plug comes out." : "Nobody plugged you."); return; }
      if ((m = /^mood(?:\s+(sweet|dirty|rough))?$/.exec(lw))) { if (m[1]) setMood(m[1]); else local("Mood: " + MOOD_NAME[moodWith(0)] + ". /pm mood sweet|dirty|rough. A scene uses whichever of you picked last."); return; }
      if (lw === "recap") { if (scene) local("📝 So far: " + recapText(scene), "#d8c0f0"); else local(ST.lastRecap ? "📝 " + ST.lastRecap.text + " (" + ago(ST.lastRecap.at) + ")" : "No scene yet.", "#d8c0f0"); return; }
      if (/^(?:ach|achievements?)$/.test(lw)) { local("🏆 " + achCount() + " / " + ACH.length + ": " + ACH.map(([id, t]) => (ST.ach[id] ? "✓ " : "· ") + t).join(", ")); return; }
      if (lw === "sore") { local("Sore: " + SORE_SPOTS.filter((k) => k !== "vulva" || hasVagina(P())).map((k) => SORE_NAME[k] + " " + soreOf(k).toFixed(1) + " (" + soreWord(soreOf(k)) + ")").join(" · ") + (now() < (ST.careUntil || 0) ? " · aftercare: healing 3× faster" : "")); return; }
      if ((m = /^(?:ass|hole|holes|gape|stretch)(?:\s+(close|reset))?$/.exec(lw))) { if (m[1]) { gapeClose(m[1] === "reset"); bridgeNudge(); } local((m[1] === "reset" ? "Training reset. " : m[1] === "close" ? "Closed back up to your trained size. " : "") + gapeStatus().trim()); return; }
      if ((m = /^trace(?:\s+(live|clear|off))?$/.exec(lw))) {
        if (m[1] === "clear") { TRACE.length = 0; local("Trace cleared."); return; }
        if (m[1] === "off") { setTraceLive(false); local("Live trace off."); return; }
        if (m[1] === "live") { setTraceLive(!traceLive); local(traceLive ? "Live trace on: every action Playmates sees prints here. /pm trace live again to stop." : "Live trace off."); return; }
        local(TRACE.length ? "Last " + TRACE.length + " actions Playmates saw (newest last):\n" + TRACE.map(traceFmt).join("\n") : "Nothing seen yet. Do something with another character in a chat room, then run /pm trace again.");
        return;
      }
      if (lw === "debug") { local(debugText()); return; }
      if (lw === "stats") { local(statsText()); return; }
      if ((m = /^body(?:\s+(auto|pussy|cock|both))?$/.exec(lw))) { if (m[1]) { S.anatomy = m[1]; anaCache.clear(); save(); helloSoon(); } local("Body: " + anaWord(anatomy(P())) + " (from " + anatomy(P()).source + "). Set it with /pm body auto|pussy|cock|both."); return; }
      if (lw === "bridge") { local(bridgeText()); return; }
      if (lw === "toys") { const t = myToys(); local(t.length ? t.map((x) => x.label + " [" + x.group + "]: " + toyActs(x).join(", ") + (x.a.auto ? ", auto" : "") + (x.a.lactate ? ", lactation" : "")).join("\n") : "No crafted toys with Playmates keywords on you."); return; }
      if ((m = /^toy\s+(\S+)\s+(inflate|deflate|squirt|buzz|thrust|pump|milk|empty|leak|climax)$/i.exec(a))) {
        const C = findChar(m[1]); if (!C) { local("Who? A name or member number in this room."); return; }
        if (C.MemberNumber === me()) { if (keyBlocks("toys")) { local("Your keyholder doesn't let you play with your own toys while you're locked in."); return; } const ty = myToys().find((x) => toyActs(x).includes(m[2].toLowerCase())); if (!ty || !toyAct(ty, m[2].toLowerCase(), me())) local("None of your toys can do that."); return; }
        if (!peers.has(C.MemberNumber)) { local(nameOfC(C) + " isn't running BnB Playmates."); return; }
        send("toy", { act: m[2].toLowerCase() }, C.MemberNumber); return;
      }
      if ((m = /^(wash|rinse|clean|shower)(?:\s+(.+))?$/.exec(lw))) {
        const mode = m[1] === "rinse" ? "rinse" : "wash", who = m[2] ? findChar(m[2]) : null;
        if (m[2] && !who) { local("Who? A name or member number in this room."); return; }
        if (!who || who.MemberNumber === me()) { washBody(mode, me()); return; }
        if (!peers.has(who.MemberNumber)) { local(nameOfC(who) + " isn't running BnB Playmates, so it can't wash them."); return; }
        send("wash", { mode }, who.MemberNumber); local("Washing " + nameOfC(who) + "..."); return;
      }
      if (lw === "milk") { local("Milk: " + amountSay(ST.breast.milk) + " / " + amountSay(milkCap()) + (lactating() ? ", lactating" : ", not lactating")); return; }
      local("/pm status · stats · actions · bound · mood [sweet|dirty|rough] · recap · ach · sore · plug · unplug · body [auto|pussy|cock|both] · debug · bridge · trace [live|clear] · ass [close|reset] · page · safeword · pause · ok · selftest · export [backup] · out [face|chest|tummy|back|thighs|hair] · in · toys · toy <who> <action> · milk · wash [who] · rinse [who]");
    },
  }]);
}
function safeword() {
  for (const h of HOLES) scaleHole(h, 0);
  ST.belly.air = {}; ST.breast.milk = 0; ST.preg = null; ST.breast.lactUntil = 0; gapeClose(false);
  setNextFinish(null); setLastOut(null); lastIn.clear(); unseal(); setScene(null); remotePause(); klockSafeword(); irlStop(true);
  save(); bridgeNudge(); helloSoon();
  local("Safeword: belly emptied, toys deflated, milk and pregnancy cleared. (Stretch and stats are kept; reset them on the page.)");
  refreshPage();
}

export { findChar, statusText, debugText, bridgeText, boundText, commands, safeword };

