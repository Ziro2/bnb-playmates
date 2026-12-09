import { W, warn } from "../core/00-core.js";
import { S, ST, save } from "../core/01-settings.js";
import { P, inRoom, me, nameOf, partnerHit, statLog } from "../game/02-game-helpers.js";
import { local, oops, say } from "../interaction/03-talking.js";
import { line } from "../interaction/04-lines.js";
import { companionHere } from "../game/11-bridge.js";
import { esc, refreshPage } from "../ui/14-page.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  WASHING: the stains BnB leaves on you
//  • The game's own "Splatters" item, which BnB's Companion puts in the first free slot of Mask / FaceMarkings /
//    BodyMarkings (extension/src/marks.js SPLAT_GROUPS), and its "BodyWritings" in BodyMarkings / ClothAccessory.
//    These are real worn items: we take them off and send your appearance once. Locked ones are left alone, like BnB does.
//  • The Companion's own drawn messes (extension/src/messes.js) live inside the Companion. It has no public wash, only
//    the bot's ?wash. Order we try: FarmhandCompanion.wash() if a future Companion adds one; then bnbLocalWash() (hands
//    the Companion's own hook the bot's hidden "mark" {wash} locally, so the goo comes off at once; setting washBnb);
//    last, empty its saved copy ("farmhand-messes@<member number>" in localStorage) so they're gone after a reload.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const SPLAT_GROUPS = ["Mask", "FaceMarkings", "BodyMarkings"], WRITE_GROUPS = ["BodyMarkings", "ClothAccessory"];
const STAIN_SLOT = /^(?:Mask|FaceMarkings\w*|BodyMarkings\w*|Fluids)$/;           // where the game (and mods) keep marks on skin
const STAIN_NAME = /splatter|semen|\bcum|fluid|drip|goo\b|slime|mess|sticky/i;
const MESS_KEY = "farmhand-messes";
function stainItems(C, ink) {
  return ((C && C.Appearance) || []).filter((it) => {
    const g = it && it.Asset && it.Asset.Group && it.Asset.Group.Name; if (!g) return false;
    const nm = String(it.Asset.Name || "") + " " + String(it.Asset.Description || "");
    return (it.Asset.Name === "Splatters" && SPLAT_GROUPS.includes(g)) || (STAIN_SLOT.test(g) && STAIN_NAME.test(nm)) || (ink && it.Asset.Name === "BodyWritings" && WRITE_GROUPS.includes(g));
  });
}
const lockedItem = (it) => !!(it && it.Property && it.Property.LockedBy);
const messKeys = () => [MESS_KEY + "@" + me(), MESS_KEY];   // this account's, and the old shared name from before BnB's Nov 24 update
const messLen = (k) => { try { const v = JSON.parse(localStorage.getItem(k) || "[]"); return Array.isArray(v) ? v.length : 0; } catch (e) { return 0; } };
function drawnMessCount() { return messKeys().reduce((a, k) => a + messLen(k), 0); }
const BNB_BOT = 260239, FARM_MSG = "FarmhandMsg";
function bnbLocalWash(rinse) {
  if (!S.washBnb || !companionHere() || typeof W.ChatRoomMessage !== "function") return false;
  try { W.ChatRoomMessage({ Type: "Hidden", Content: FARM_MSG, Sender: BNB_BOT, Dictionary: rinse ? { type: "mark", rinse: true } : { type: "mark", wash: true } }); return true; }
  catch (e) { oops("BnB wash", e); return false; }
}
function washCompanionMesses(rinse) {
  try { const F = W.FarmhandCompanion; if (F && typeof F[rinse ? "rinse" : "wash"] === "function") { F[rinse ? "rinse" : "wash"](); return "live"; } } catch (e) { /* below */ }
  if (bnbLocalWash(rinse)) return "bnb";
  if (rinse) return "";   // a rinse leaves the drawn ones be: there's no live way to take just some
  try {
    if (!drawnMessCount()) return "";
    for (const k of messKeys()) if (messLen(k)) localStorage.setItem(k, "[]");
    return "saved";
  } catch (e) { return ""; }
}
// mode: "wash" (everything) or "rinse" (one splatter). by: who did it (0 or me = yourself). Returns what came off.
function washBody(mode, by) {
  const C = P(); if (!C) return null;
  const rinse = mode === "rinse";
  const freeBefore = stainItems(C, S.washInk && !rinse).filter((it) => !lockedItem(it)).length, drawnBefore = drawnMessCount();
  const drawn = S.washMesses ? washCompanionMesses(rinse) : "";
  const all = stainItems(C, S.washInk && !rinse), stuck = all.filter(lockedItem);
  let off = all.filter((it) => !lockedItem(it));
  // BnB's own wash already took its splatters off (a rinse takes one): count those, don't take another on top of a rinse
  let removed = drawn === "bnb" ? Math.max(0, freeBefore - off.length) : 0;
  if (rinse) off = removed ? [] : off.filter((it) => it.Asset.Name === "Splatters").slice(0, 1);
  for (const it of off) {
    try { if (typeof W.InventoryRemove === "function") { W.InventoryRemove(C, it.Asset.Group.Name, false); removed++; } } catch (e) { warn("wash:", e); }
  }
  if (removed) {
    try {
      if (inRoom() && typeof W.ChatRoomCharacterUpdate === "function") W.ChatRoomCharacterUpdate(C);
      else if (typeof W.CharacterRefresh === "function") W.CharacterRefresh(C);
    } catch (e) { warn("wash update:", e); }
  }
  const someone = by && by !== me();
  const drawnGone = drawn === "bnb" ? Math.max(0, drawnBefore - drawnMessCount()) : 0;
  if (removed || drawn) { ST.stats.washes++; if (someone) { ST.stats.washedBy++; partnerHit(by, "washed you"); } statLog((someone ? nameOf(by) + " washed you" : rinse ? "You rinsed off" : "You washed up")); save(); }
  if (removed || drawn) say(line((rinse ? "rinse" : "wash") + (someone ? "_by" : "_self"), me(), { t: someone ? by : 0 }));
  const notes = [];
  if (removed) notes.push(removed + " game splatter" + (removed > 1 ? "s" : "") + " washed off");
  if (stuck.length) notes.push(stuck.length + " locked one" + (stuck.length > 1 ? "s" : "") + " left on (" + stuck.map((it) => it.Asset.Group.Name).join(", ") + ")");
  if (drawn === "saved") notes.push("the Companion's drawn messes are cleared from its save and vanish on your next reload (the Companion has no live wash; BnB's ?wash at the farm clears them now)");
  if (drawn === "live") notes.push("the Companion's drawn messes washed off");
  if (drawn === "bnb") notes.push(rinse ? "BnB rinsed one drawn mess off" : "BnB's drawn messes washed off" + (drawnGone ? " (" + drawnGone + ")" : ""));
  if (!notes.length) notes.push(rinse ? "nothing to rinse off" : "you're already clean" + (S.washInk ? "" : " (body writing is kept: turn on \"Wash off body writing\" to remove it)"));
  local((someone ? nameOf(by) + " washed you: " : rinse ? "Rinse: " : "Wash: ") + notes.join("; ") + ".");
  refreshPage();
  return { removed, stuck: stuck.length, drawn };
}
function washHtml() {
  const C = P(), sp = stainItems(C, false), ink = stainItems(C, true).filter((it) => it.Asset.Name === "BodyWritings");
  const list = (a) => a.map((it) => esc(it.Asset.Group.Name) + (lockedItem(it) ? " (locked)" : "")).join(", ") || "none";
  return `<div class="pm-card"><h3>Stains on you now</h3>
    <div class="pm-row"><div class="pm-l"><b>Game splatters</b><small>The game's "Splatters" item BnB puts on you: ${list(sp)}</small></div><span>${sp.length}</span></div>
    <div class="pm-row"><div class="pm-l"><b>Body writing</b><small>BnB's "BodyWritings": ${list(ink)}</small></div><span>${ink.length}</span></div>
    <div class="pm-row"><div class="pm-l"><b>Companion's drawn messes</b><small>Drawn by the Companion. ${S.washBnb ? "Wash runs BnB's own wash, so they come off right away." : "Wash clears the save; they leave on the next reload (turn on \"Use BnB's own wash\" to take them off at once)."}</small></div><span>${drawnMessCount()}</span></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="pm-b" data-do="wash">Wash everything off</button><button class="pm-b" data-do="rinse">Rinse (one splatter)</button></div></div>`;
}

export { SPLAT_GROUPS, WRITE_GROUPS, STAIN_SLOT, STAIN_NAME, MESS_KEY, stainItems, lockedItem, messKeys, messLen, drawnMessCount, BNB_BOT, FARM_MSG, bnbLocalWash, washCompanionMesses, washBody, washHtml };
