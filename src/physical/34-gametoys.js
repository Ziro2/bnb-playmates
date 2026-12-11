import { clamp } from "../core/00-core.js";
import { S, keyBlocks } from "../core/01-settings.js";
import { me, nameOf } from "../game/02-game-helpers.js";
import { esc } from "../ui/14-page.js";
import { drawPhone } from "../communication/23-phone.js";
import { peers } from "./09-room.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  GAME TOYS in the Remote app (0.22): the game's own vibrators (eggs, bullets, vibrating panties and so on) on you and on the people
//  in the room, driven from the phone: intensity (Off to Maximum) and, on simple vibrators, Random / Tease / Escalate / Edge / Deny.
//  This works on the item itself, the way the game's own vibrator remote does: it changes the item's Mode / Intensity / Effect and sends
//  the update to the game, and the game announces it in chat. It needs no Playmates on the other side.
//  Rules it follows (so it can't do more than the game itself would let you):
//   · the game's own item permissions: ServerChatRoomGetAllowItem(you, them) and InventoryBlockedOrLimited(them, item)
//   · someone running Playmates who has paused remote control (safeword) is left alone
//  Vibration only for now: no shocks, orgasm settings or chastity shields. Switch it off in Narration → Game toys in the Remote app.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const LEVELS = ["Off", "Low", "Medium", "High", "Maximum"];
const VIBE_MODES = ["Off", "Low", "Medium", "High", "Maximum", "Random", "Tease", "Escalate", "Deny", "Edge"];   // the order the game stores in TypeRecord.vibrating
const ADV = ["Random", "Tease", "Escalate", "Edge", "Deny"];
const ADV_NAME = { Random: "Random", Tease: "Tease", Escalate: "Escalate", Edge: "Edge", Deny: "Deny" };

const eff = (it) => (it && it.Asset && Array.isArray(it.Asset.AllowEffect) ? it.Asset.AllowEffect : []);
const isVibe = (it) => it && it.Asset && it.Asset.Group && (eff(it).includes("Vibrating") || eff(it).includes("Egged"));
const safe = (fn, dflt) => { try { return fn(); } catch (e) { return dflt; } };
const people = () => { const seen = new Set(); return (typeof ChatRoomCharacter !== "undefined" && Array.isArray(ChatRoomCharacter) ? ChatRoomCharacter : []).filter((c) => c && c.MemberNumber && !seen.has(c.MemberNumber) && seen.add(c.MemberNumber)); };
const charBy = (mn) => people().find((c) => c.MemberNumber === mn) || null;
const label = (C) => (C.MemberNumber === me() ? "You" : nameOf(C.MemberNumber));

// why you can't use this item on them right now ("" = you can)
function why(C, it) {
  if (C.MemberNumber !== me() && typeof ServerChatRoomGetAllowItem === "function" && !safe(() => ServerChatRoomGetAllowItem(Player, C), true)) return "their item permissions don't allow you";
  if (typeof InventoryBlockedOrLimited === "function" && safe(() => InventoryBlockedOrLimited(C, it), false)) return "that item is blocked or limited for you";
  const pr = peers.get(C.MemberNumber);
  if (pr && pr.rc && pr.rc.paused) return "they have paused remote control";
  return "";
}
function toysOf(C) {
  return (Array.isArray(C.Appearance) ? C.Appearance : []).filter(isVibe).map((it) => {
    const P = it.Property || {}, tr = P.TypeRecord || {}, g = it.Asset.Group.Name;
    return { group: g, asset: it.Asset.Name, key: g + "|" + it.Asset.Name, name: (it.Craft && it.Craft.Name) || it.Asset.Description || it.Asset.Name,
      mode: String(P.Mode || "Off"), level: clamp((Number.isInteger(P.Intensity) ? P.Intensity : -1) + 1, 0, 4), simple: "vibrating" in tr, why: why(C, it) };
  });
}

// set an item's vibration: want = { level: 0-4 } or { mode: "Random" | "Tease" | "Escalate" | "Edge" | "Deny" }. Returns "" or what went wrong.
function setVibe(C, group, asset, want) {
  const it = InventoryGet(C, group);
  if (!it || it.Asset.Name !== asset) return "That item isn't on them any more.";
  const bad = why(C, it); if (bad) return "Can't: " + bad + ".";
  const P = it.Property || {}, tr = P.TypeRecord || {}, allow = eff(it), old = Number.isInteger(P.Intensity) ? P.Intensity : -1;
  let mode, bcInt;
  if (want.mode) {
    if (!ADV.includes(want.mode) || !("vibrating" in tr)) return "This item only has the basic levels.";
    mode = want.mode; bcInt = mode === "Edge" || mode === "Deny" ? 0 : Math.max(0, old);
  } else { const lv = clamp(Math.round(Number(want.level) || 0), 0, 4); mode = LEVELS[lv]; bcInt = lv - 1; }
  const off = mode === "Off";
  let Effect = Array.isArray(P.Effect) ? P.Effect.slice() : [];
  if (allow.includes("Vibrating")) Effect = off || mode === "Deny" ? Effect.filter((e) => e !== "Vibrating") : Effect.includes("Vibrating") ? Effect : Effect.concat(["Vibrating"]);
  if (allow.includes("Edged")) Effect = mode === "Edge" ? (Effect.includes("Edged") ? Effect : Effect.concat(["Edged"])) : Effect.filter((e) => e !== "Edged");
  let TypeRecord = tr;
  if ("vibrating" in tr) TypeRecord = Object.assign({}, tr, { vibrating: Math.max(0, VIBE_MODES.indexOf(mode)) });
  else if ("i" in tr) TypeRecord = Object.assign({}, tr, { i: off ? 0 : bcInt + 1 });
  const Property = Object.assign({}, P, { Mode: mode, Intensity: off ? -1 : bcInt, Effect, TypeRecord });
  const pkt = { Target: C.MemberNumber, Group: group, Name: it.Asset.Name, Color: it.Color != null ? it.Color : "Default", Difficulty: (it.Difficulty || 0) - (it.Asset.Difficulty || 0), Property };
  if (it.Craft != null) pkt.Craft = it.Craft;
  ServerSend("ChatRoomCharacterItemUpdate", pkt);
  const content = want.mode ? "VibeModeAction" + mode : "VibeModeAction" + (Property.Intensity >= old ? "Increase" : "Decrease") + "To" + Property.Intensity;
  ServerSend("ChatRoomChat", { Content: content, Type: "Action", Dictionary: [{ SourceCharacter: me() }, { Tag: "DestinationCharacter", MemberNumber: C.MemberNumber, Text: label(C) === "You" ? nameOf(me()) : nameOf(C.MemberNumber) }, { Tag: "AssetName", AssetName: it.Asset.Name, GroupName: group }] });
  it.Property = Property; safe(() => CharacterRefresh(C, false));
  return "";
}

// ── the screen: people, then their vibrators, then the controls ──
let gt = { mn: 0, key: "", info: "" };
function gameToysHtml() {
  if (S.gameToys === false) return "";
  const btn = (txt, attrs, cls) => `<button ${cls ? `class="${cls}" ` : ""}${attrs}>${esc(txt)}</button>`;
  let C = gt.mn ? charBy(gt.mn) : null; if (!C) { gt.mn = 0; gt.key = ""; C = null; }
  let body;
  if (!C) {
    const rows = people().map((c) => [c, toysOf(c)]).filter(([, t]) => t.length);
    body = rows.length ? `<div>${rows.map(([c, t]) => btn(label(c) + " (" + t.length + ")", `data-gt="who" data-mn="${c.MemberNumber}"`)).join("")}</div>` : `<small>Nobody here is wearing a vibrator.</small>`;
  } else {
    const toys = toysOf(C), t = toys.find((x) => x.key === gt.key);
    if (gt.key && !t) gt.key = "";
    if (!t) body = `<div>${btn("‹ Back", 'data-gt="back"')}</div><b>${esc(label(C))}</b>` + (toys.length ? toys.map((x) => `<div>${x.why ? `<small>${esc(x.name)}: can't (${esc(x.why)})</small>` : btn(x.name + " · " + x.mode, `data-gt="item" data-ik="${esc(x.key)}"`)}</div>`).join("") : "<small>No vibrators on them any more.</small>");
    else body = `<div>${btn("‹ Back", 'data-gt="back"')}</div><b>${esc(t.name)}</b> <small>on ${esc(label(C))} · now ${esc(t.mode)}</small>
      <div>${LEVELS.map((l, i) => btn(l, `data-gt="set" data-lvl="${i}" aria-pressed="${t.mode === l}"`, t.mode === l ? "on" : "")).join("")}</div>
      ${t.simple ? `<div>${ADV.map((m) => btn(ADV_NAME[m], `data-gt="mode" data-mode="${m}" aria-pressed="${t.mode === m}"`, t.mode === m ? "on" : "")).join("")}</div>` : "<small>This item only has the basic levels.</small>"}`;
  }
  return `<div class="rc-s"><h4>Game toys</h4><small>The game's own vibrators, on you and the people here. Uses the game's item permissions.</small>${body}${gt.info ? `<div role="status"><small>${esc(gt.info)}</small></div>` : ""}</div>`;
}
function gtClick(d) {
  const a = d.gt; gt.info = "";
  if (a === "who") { gt.mn = Number(d.mn) || 0; gt.key = ""; }
  else if (a === "item") gt.key = String(d.ik || "");
  else if (a === "back") { if (gt.key) gt.key = ""; else gt.mn = 0; }
  else if (a === "set" || a === "mode") {
    const C = charBy(gt.mn), t = C ? toysOf(C).find((x) => x.key === gt.key) : null;
    gt.info = !t ? "That item isn't on them any more." : C.MemberNumber === me() && keyBlocks("toys") ? "Your keyholder doesn't let you play with your own toys while you're locked in." : setVibe(C, t.group, t.asset, a === "set" ? { level: Number(d.lvl) } : { mode: String(d.mode) });
  }
  drawPhone();
}
export { gameToysHtml, gtClick, toysOf, setVibe };
